// The orange strip at the top of pages that use sample data for now
export default function PreviewBanner({ version }) {
  return (
    <p className="preview-banner" role="note">
      <b>Preview</b> · sample data, nothing is saved yet. This page starts working in Version {version}.
    </p>
  );
}
