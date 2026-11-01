// The four agents run in this order for every brief, so the numbering is real.
const STEPS = [
  {
    name: "Curator",
    body: "Reads the last day's stories on each topic and picks the ones worth your time.",
  },
  {
    name: "Researcher",
    body: "Opens each source and reads the full article, not just the headline or the feed excerpt.",
  },
  {
    name: "Writer",
    body: "Writes a plain summary and a line on why the story matters. Give us your role and that line is written for it.",
  },
  {
    name: "Editor",
    body: "Checks every claim against the source. Anything it can't verify is cut before it reaches you.",
  },
];

export function HowItWorks() {
  return (
    <section id="how" className="scroll-mt-6 border-t border-line/60">
      <div className="mx-auto max-w-6xl px-6 py-24">
        <h2 className="max-w-2xl font-display text-title font-bold leading-[1] tracking-[-0.035em] text-star">
          Four steps, one brief, every source attached.
        </h2>
        <p className="mt-5 max-w-xl text-body leading-[1.65] text-haze">
          Each step hands its work to the next, and no story is sent without a link to where it came from.
        </p>

        <ol className="mt-14 grid gap-px overflow-hidden rounded-[20px] border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((step, i) => (
            <li key={step.name} className="relative bg-night-2/90 p-7">
              <span className="font-display text-section font-bold leading-none tracking-[-0.04em] text-haze">
                {i + 1}
              </span>
              <h3 className="mt-6 font-display text-xl font-semibold tracking-[-0.02em] text-star">{step.name}</h3>
              <p className="mt-2 text-body-sm leading-[1.6] text-haze">{step.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
