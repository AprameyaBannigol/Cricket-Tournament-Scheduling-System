export default function DashboardSummary({ icon: Icon, label, value }) {
  return <article className="content-panel organizer-summary"><span className="brand-mark"><Icon size={18} /></span><div><span className="field-note">{label}</span><strong>{value}</strong></div></article>
}
