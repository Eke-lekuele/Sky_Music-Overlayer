export default function Index() {
  return (
    <iframe
      title="Sky Music Overlayer"
      src="sky/app.html?mode=control"
      style={{ position: "fixed", inset: 0, width: "100%", height: "100%", border: 0 }}
    />
  );
}