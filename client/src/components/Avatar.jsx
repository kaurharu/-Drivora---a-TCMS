// Round profile picture. Shows the photo if there is one, otherwise the person's initials.
export default function Avatar({ photo, name = '', size = 56 }) {
  const initials = name.split(' ').filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?';
  return (
    <div className="avatar" style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden="true">
      {photo ? <img src={photo} alt="" /> : initials}
    </div>
  );
}
