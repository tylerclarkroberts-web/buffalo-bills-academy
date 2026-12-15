// Which GFR Party players have a selfie avatar, and where its PNG lives. Pure JS so Node tests can import it.
export function hasPhoto(person) {
  return Boolean(person?.id && person?.avatar?.kind === 'photo');
}

export function photoUrl(person) {
  return hasPhoto(person) ? `/api/avatars/${encodeURIComponent(person.id)}.png?v=${person.avatar.v || 0}` : null;
}
