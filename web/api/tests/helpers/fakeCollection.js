/**
 * Minimal in-memory stand-in for the subset of the Mongoose API the
 * identity/auth/KYC service modules actually use (find/findOne with
 * .select()/.sort(), create, findById, findByIdAndUpdate, updateMany,
 * instance.save(), countDocuments).
 *
 * Why this exists: the sandbox this was built in blocks network access to
 * MongoDB's binary CDN, so mongodb-memory-server (the usual zero-infra way
 * to integration-test against a real Mongo) cannot download `mongod`. These
 * are true unit tests against an in-memory fake with the same call shape as
 * the real model — every method here is real, valid Mongoose API (e.g.
 * `Model.findOne(filter).sort({field:-1})` works identically against a real
 * MongoDB). Swap back to mongodb-memory-server (or a docker-compose
 * MongoDB) for real integration coverage once this runs somewhere with
 * network/Docker access — see the root README's "Outstanding decisions".
 */
let idCounter = 0;
// A random run prefix, not just a sequential counter, so ids are unique
// across separate `vitest run` invocations too — some tests (M03-M06) key
// real PostgreSQL ledger rows off these ids via owner_id, and that ledger
// database persists between test runs (it is not truncated), so a purely
// sequential id would collide with a previous run's leftover ledger data
// and silently double up balances.
const runPrefix = Math.random().toString(36).slice(2, 10);

function nextId() {
  idCounter += 1;
  return `fake-id-${runPrefix}-${idCounter}`;
}

function getPath(obj, pathStr) {
  return pathStr.split('.').reduce((acc, key) => (acc == null ? acc : acc[key]), obj);
}

const OPERATORS = {
  $ne: (a, e) => a !== e,
  $in: (a, e) => (Array.isArray(a) ? a.some((v) => e.includes(v)) : e.includes(a)),
  $nin: (a, e) => !OPERATORS.$in(a, e),
  $gte: (a, e) => a >= e,
  $lte: (a, e) => a <= e,
  $lt: (a, e) => a < e,
  $regex: (a, e, { $options }) => typeof a === 'string' && new RegExp(e, $options).test(a),
  $options: () => true,
};

function matchesValue(actual, expected) {
  if (expected === null) return actual == null; // as in MongoDB, null also matches a missing field
  if (expected && typeof expected === 'object' && Object.keys(expected).some((k) => k in OPERATORS)) {
    return Object.entries(expected).every(([op, value]) => OPERATORS[op](actual, value, expected));
  }
  if (Array.isArray(actual)) return actual.includes(expected);
  return actual === expected;
}

function matches(doc, filter) {
  return Object.entries(filter).every(([key, expected]) =>
    key === '$or' ? expected.some((f) => matches(doc, f)) : matchesValue(getPath(doc, key), expected),
  );
}

function applySort(list, sortSpec) {
  if (!sortSpec) return list;
  const entries = Object.entries(sortSpec);
  return [...list].sort((a, b) => {
    for (const [field, dir] of entries) {
      const av = getPath(a, field);
      const bv = getPath(b, field);
      if (av < bv) return dir > 0 ? -1 : 1;
      if (av > bv) return dir > 0 ? 1 : -1;
    }
    return 0;
  });
}

export function createFakeCollection() {
  const store = new Map();

  class FakeQuery {
    constructor(getList, { single = false } = {}) {
      this._getList = getList; // () => array of plain docs (snapshot, pre-sort)
      this._sortSpec = null;
      this._single = single;
    }
    select() {
      return this; // no-op: the fake store always has every field present
    }
    sort(spec) {
      this._sortSpec = spec;
      return this;
    }
    limit(n) {
      this._limit = n;
      return this;
    }
    skip(n) {
      this._skip = n;
      return this;
    }
    async _resolve() {
      let list = this._getList();
      list = applySort(list, this._sortSpec);
      if (this._skip) list = list.slice(this._skip);
      if (this._limit) list = list.slice(0, this._limit);
      const attached = list.map(attachInstanceMethods);
      return this._single ? attached[0] || null : attached;
    }
    then(resolve, reject) {
      return this._resolve().then(resolve, reject);
    }
  }

  function attachInstanceMethods(doc) {
    const copy = { ...doc };
    copy.save = async () => {
      copy.updatedAt = new Date();
      store.set(copy.id, { ...copy });
      delete store.get(copy.id).save;
      return copy;
    };
    return copy;
  }

  return {
    async create(data) {
      const id = nextId();
      const now = new Date();
      // Mimics Mongoose's `{ timestamps: true }` schema option, which every
      // model here relies on (e.g. Otp/KycCase sort by createdAt) and which
      // would otherwise silently be `undefined` in this fake, breaking any
      // sort/expiry/cooldown comparison that depends on it.
      // Both `id` (the field most service code here reads back) and `_id`
      // (what a real Mongoose document also exposes, and what M03-M06's
      // wallet/family/fx services query by — e.g. `Wallet.find({ _id: {
      // $in: [...] } })`) must resolve to the same value, or queries that
      // are valid against a real model would silently match nothing here.
      const doc = { createdAt: now, updatedAt: now, id, _id: id, ...data };
      store.set(id, doc);
      return attachInstanceMethods(doc);
    },
    find(filter = {}) {
      return new FakeQuery(() => [...store.values()].filter((doc) => matches(doc, filter)));
    },
    findOne(filter = {}) {
      return new FakeQuery(() => [...store.values()].filter((doc) => matches(doc, filter)), {
        single: true,
      });
    },
    findById(id) {
      return new FakeQuery(() => {
        const found = store.get(id);
        return found ? [found] : [];
      }, { single: true });
    },
    async findByIdAndUpdate(id, update) {
      const found = store.get(id);
      if (!found) return null;
      const updated = { ...found, ...stripOperators(update), updatedAt: new Date() };
      store.set(id, updated);
      return attachInstanceMethods(updated);
    },
    async findOneAndUpdate(filter, update) {
      const found = [...store.values()].find((doc) => matches(doc, filter));
      if (!found) return null;
      store.set(found.id, { ...found, ...stripOperators(update), updatedAt: new Date() });
      return attachInstanceMethods(found);
    },
    async updateMany(filter, update) {
      for (const [key, doc] of store.entries()) {
        if (matches(doc, filter)) {
          store.set(key, { ...doc, ...stripOperators(update), updatedAt: new Date() });
        }
      }
    },
    async countDocuments(filter = {}) {
      return [...store.values()].filter((doc) => matches(doc, filter)).length;
    },
    async deleteOne(filter) {
      const found = [...store.values()].find((doc) => matches(doc, filter));
      if (found) store.delete(found.id);
    },
    async deleteMany() {
      store.clear();
    },
    _store: store,
  };
}

/** Flattens simple Mongoose update operators ($set) for the fake's purposes. */
function stripOperators(update) {
  if (update && update.$set) return update.$set;
  return update;
}
