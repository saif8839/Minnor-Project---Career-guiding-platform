// Upload permission requires explicit approval (role 'expert' AND expertStatus 'approved').
// Accounts created before expert approval existed have role 'expert' and no/`none` status:
// they are NOT implicitly approved. Their records are never rewritten automatically, their
// existing public mentor content is untouched, and they can request verification through the
// normal request-expert flow. See server/scripts/approve-expert.js and README.
function effectiveExpertStatus(user) {
  return user?.expertStatus || 'none';
}

function isApprovedExpert(user) {
  return user?.role === 'expert' && user?.expertStatus === 'approved';
}

function publicUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    expertStatus: effectiveExpertStatus(user),
  };
}

async function approveExpertUser(user) {
  user.role = 'expert';
  user.expertStatus = 'approved';
  await user.save();
  return user;
}

async function rejectExpertUser(user) {
  user.role = 'student';
  user.expertStatus = 'rejected';
  await user.save();
  return user;
}

module.exports = {
  effectiveExpertStatus,
  isApprovedExpert,
  publicUser,
  approveExpertUser,
  rejectExpertUser,
};
