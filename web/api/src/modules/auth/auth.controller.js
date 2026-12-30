import * as authService from './auth.service.js';
import * as pinService from './pin.service.js';

function requestMetaFrom(req) {
  return { ip: req.ip, userAgent: req.headers['user-agent'] };
}

export async function registerHandler(req, res, next) {
  try {
    const result = await authService.register(req.body, { correlationId: req.correlationId });
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function otpRequestHandler(req, res, next) {
  try {
    const result = await authService.requestOtpForPhone(req.body);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function otpVerifyHandler(req, res, next) {
  try {
    const result = await authService.verifyOtpAndAuthenticate(
      { ...req.body, requestMeta: requestMetaFrom(req) },
      { correlationId: req.correlationId },
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function loginHandler(req, res, next) {
  try {
    const result = await authService.login(
      { ...req.body, requestMeta: requestMetaFrom(req) },
      { correlationId: req.correlationId },
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function refreshHandler(req, res, next) {
  try {
    const result = await authService.refresh(
      { ...req.body, requestMeta: requestMetaFrom(req) },
      { correlationId: req.correlationId },
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function logoutHandler(req, res, next) {
  try {
    await authService.logout(req.body, { correlationId: req.correlationId });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function forgotPasswordHandler(req, res, next) {
  try {
    const result = await authService.forgotPassword(req.body);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function resetPasswordHandler(req, res, next) {
  try {
    await authService.resetPassword(req.body, { correlationId: req.correlationId });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function changePasswordHandler(req, res, next) {
  try {
    await authService.changePassword(req.user.sub, req.body, { correlationId: req.correlationId });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function createPinHandler(req, res, next) {
  try {
    await pinService.setPin(req.user.sub, req.body, { correlationId: req.correlationId });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
}

export async function verifyPinHandler(req, res, next) {
  try {
    await pinService.verifyPin(req.user.sub, req.body.pin, { correlationId: req.correlationId });
    res.status(200).json({ verified: true });
  } catch (err) {
    next(err);
  }
}

export async function meHandler(req, res, next) {
  try {
    const profile = await authService.getProfile(req.user.sub);
    res.status(200).json(profile);
  } catch (err) {
    next(err);
  }
}
