export function isApprovedExpert(user) {
  return !!user && user.role === 'expert' && user.expertStatus === 'approved';
}

export function isPendingExpert(user) {
  return user?.expertStatus === 'pending';
}

export function isRejectedExpert(user) {
  return user?.expertStatus === 'rejected';
}
