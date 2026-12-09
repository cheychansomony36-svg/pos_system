export default function PageListHeading({ title, count, singular, plural }) {
  return (
    <div className="page-list-heading">
      <h1 className="page-list-title">{title}</h1>
      <p className="page-list-summary">
        Total: {count} {count === 1 ? singular : plural}
      </p>
    </div>
  );
}
