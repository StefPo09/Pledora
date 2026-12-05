import { PLANS } from "@/content/plans";

export default function Home() {
  return (
    <main style={{ maxWidth: 1120, margin: "0 auto", padding: "64px 24px" }}>
      <h1>Pledora</h1>
      <p>Prove that your organization delivered what it promised.</p>
      <section id="pricing">
        {Object.entries(PLANS).map(([id, plan]) => (
          <article key={id}>
            <h2>{plan.label}</h2>
            <p>{plan.monthlyPriceEur === 0 ? "Free" : `EUR ${plan.monthlyPriceEur}/month`}</p>
          </article>
        ))}
      </section>
    </main>
  );
}
