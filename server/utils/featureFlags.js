function isMentorshipEnabled(env = process.env) {
  return env.ENABLE_MENTORSHIP === 'true';
}

module.exports = { isMentorshipEnabled };