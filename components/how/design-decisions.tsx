/** Three choices that could have gone another way, with the reason and the cost of each. */
const DECISIONS = [
  {
    choice: "A person decides every price rise",
    instead: "Approving small rises automatically",
    why: "The order is the price we agreed to pay. A rise of up to 2%, and up to ₹5,000 in total on one order, needs the buyer. Anything larger also needs the finance lead. Rises are added up per order, so ten small ones can't slip through. The 2% and ₹5,000 limits are our assumption. A company sets its own, stricter ones in its policy.",
    cost: "The buyer gets a question even for a very small rise.",
  },
  {
    choice: "A missing PO number goes to a person",
    instead: "Picking the order that fits and carrying on",
    why: "Many organisations run “No PO, No Pay”. So the app shows which order fits and why, and offers two equal buttons: confirm it, or reject the invoice and ask the supplier. A policy can also reject all of them.",
    cost: "An invoice that clearly fits one order still waits for a click.",
  },
  {
    choice: "No phone link for confirming deliveries",
    instead: "Sending the receiver a link to tap at the gate",
    why: "Anyone holding the link could confirm goods that never came, and that releases money. So only the receiver records a delivery, inside the app. The supplier's own challan is shown as a claim, not as proof.",
    cost: "The receiver needs a login and a screen.",
  },
];

export function DesignDecisions() {
  return (
    <ul className="divide-y divide-rule">
      {DECISIONS.map(({ choice, instead, why, cost }) => (
        <li key={choice} className="grid gap-x-8 gap-y-2 p-4 md:grid-cols-[minmax(0,3fr)_minmax(0,7fr)]">
          <h3 className="font-semibold">{choice}</h3>
          <dl className="grid gap-2">
            <Reason label="Instead of" text={`${instead}.`} />
            <Reason label="Why" text={why} />
            <Reason label="The cost" text={cost} />
          </dl>
        </li>
      ))}
    </ul>
  );
}

function Reason({ label, text }: { label: string; text: string }) {
  return (
    <div className="grid gap-x-4 sm:grid-cols-[5rem_1fr]">
      <dt className="text-ink-faint">{label}</dt>
      <dd>{text}</dd>
    </div>
  );
}
