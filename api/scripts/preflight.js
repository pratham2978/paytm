const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

function checkSecret(name, value) {
  if (!value || !String(value).trim()) {
    return `${name} is missing`;
  }

  if (String(value).length < 32) {
    return `${name} must contain at least 32 characters`;
  }

  return null;
}

function checkUrl(name, value) {
  if (!value || !String(value).trim()) {
    return `${name} is missing`;
  }
  try {
    const parsed = new URL(value);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return `${name} must use HTTP or HTTPS`;
    }
    return null;
  } catch {
    return `${name} is not a valid URL`;
  }
}

function runPreflight(env = process.env) {
  const errors = [];

  for (const name of ['JWT_SECRET', 'INTERNAL_API_KEY', 'SUPABASE_SERVICE_ROLE_KEY']) {
    const error = checkSecret(name, env[name]);
    if (error) errors.push(error);
  }

  const supabaseUrlErr = checkUrl('SUPABASE_URL', env.SUPABASE_URL);
  if (supabaseUrlErr) errors.push(supabaseUrlErr);

  const aiUrl = env.AI_SERVICE_URL || env.AI_ENGINE_URL;
  const aiUrlErr = checkUrl('AI_SERVICE_URL', aiUrl);
  if (aiUrlErr) errors.push(aiUrlErr);

  if (errors.length > 0) {
    console.error('\nPREFLIGHT FAILED');
    errors.forEach((error) => console.error(`- ${error}`));
    process.exitCode = 1;
    return { ok: false, errors };
  }

  console.log('\nPREFLIGHT PASSED');
  console.log('Required API deployment variables are configured.');
  return { ok: true, errors: [] };
}

if (require.main === module) {
  runPreflight();
}

module.exports = {
  checkSecret,
  checkUrl,
  runPreflight,
};
