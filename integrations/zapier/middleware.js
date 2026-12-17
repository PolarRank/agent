'use strict';

const addApiKey = (request, z, bundle) => {
  if (bundle.authData && bundle.authData.apiKey) {
    request.headers = request.headers || {};
    request.headers.Authorization = `Bearer ${bundle.authData.apiKey}`;
  }
  return request;
};

// Turn { ok: false, error } into a readable Zapier error before the automatic status check runs.
const throwApiError = (response, z) => {
  if (response.status < 400) return response;
  let message = `Polar Rank returned HTTP ${response.status}`;
  try {
    const body = response.data;
    if (body && body.error) message = body.error;
  } catch (e) {
    // body was not JSON; keep the status message
  }
  if (response.status === 401) throw new z.errors.Error(message, 'AuthenticationError', 401);
  if (response.status === 429) throw new z.errors.ThrottledError(message);
  throw new z.errors.Error(message, 'ApiError', response.status);
};

const handleErrors = (response, z) =>
  response.request && response.request.skipThrowForStatus ? response : throwApiError(response, z);

module.exports = { befores: [addApiKey], afters: [handleErrors], throwApiError };
