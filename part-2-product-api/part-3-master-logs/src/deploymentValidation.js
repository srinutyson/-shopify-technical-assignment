function readText(value, field, maxLength) {
  if (typeof value !== 'string') {
    throw new Error(`${field} must be a string.`);
  }

  const normalized = value.trim();
  if (!normalized) throw new Error(`${field} is required.`);
  if (normalized.length > maxLength) {
    throw new Error(`${field} must be ${maxLength} characters or fewer.`);
  }
  return normalized;
}

export function normalizeSimulatedDeployment(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('A JSON object is required.');
  }

  const commitSha = readText(body.commitSha, 'commitSha', 40);
  if (!/^[a-f0-9]{7,40}$/i.test(commitSha)) {
    throw new Error('commitSha must be a 7–40 character hexadecimal Git commit SHA.');
  }

  const branch = readText(body.branch, 'branch', 120);
  if (!/^[A-Za-z0-9._/-]+$/.test(branch)) {
    throw new Error('branch may contain only letters, numbers, dots, underscores, slashes and hyphens.');
  }

  const environment = readText(body.environment, 'environment', 40);
  if (!['development', 'staging', 'production'].includes(environment.toLowerCase())) {
    throw new Error('environment must be development, staging or production.');
  }

  const targetTheme = readText(body.targetTheme, 'targetTheme', 120);
  return {
    commitSha: commitSha.toLowerCase(),
    branch,
    environment: environment.toLowerCase(),
    targetTheme
  };
}

