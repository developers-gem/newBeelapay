// Runs automatically on first MongoDB container start (mounted into
// /docker-entrypoint-initdb.d). Creates the indexes called out in
// 03_System_Architecture_Database_API_Integration.md Part B.2.
db = db.getSiblingDB('beelapay_dev');

db.createCollection('users');
db.users.createIndex({ phone: 1 }, { unique: true, name: 'uniq_phone' });

db.createCollection('merchants');
db.merchants.createIndex({ qrCode: 1 }, { unique: true, sparse: true, name: 'uniq_qr_code' });

db.createCollection('countryconfigs');
db.countryconfigs.createIndex({ countryCode: 1 }, { unique: true, name: 'uniq_country_code' });

db.createCollection('auditevents');
db.auditevents.createIndex({ correlationId: 1, createdAt: 1 }, { name: 'idx_correlation_created' });

db.createCollection('compliancecases');
db.compliancecases.createIndex({ status: 1 }, { name: 'idx_case_status' });

db.createCollection('refreshtokens');
db.refreshtokens.createIndex({ tokenHash: 1 }, { unique: true, name: 'uniq_token_hash' });
db.refreshtokens.createIndex({ familyId: 1 }, { name: 'idx_family_id' });

print('Beelapay MongoDB indexes initialized.');
