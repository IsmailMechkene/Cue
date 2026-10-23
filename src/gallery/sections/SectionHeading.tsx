interface Props {
  id: string;
  num: string;
  title: string;
  description: string;
}

export function SectionHeading({ id, num, title, description }: Props) {
  return (
    <div id={id} className="gallery-section">
      <span className="gallery-section__num">{num}</span>
      <h2 className="gallery-section__title">{title}</h2>
      <p className="gallery-section__desc">{description}</p>
    </div>
  );
}
