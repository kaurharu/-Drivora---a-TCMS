// A friendly page for features that are planned for a later version
export default function ComingSoon({ title, version, about }) {
  return (
    <div className="card" style={{ maxWidth: 640 }}>
      <span className="chip info" style={{ alignSelf: 'flex-start' }}>Coming in Version {version}</span>
      <h1>{title}</h1>
      <p className="muted">{about}</p>
    </div>
  );
}
