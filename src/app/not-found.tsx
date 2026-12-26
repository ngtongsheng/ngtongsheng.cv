import { IdentityMarks } from "@/identity/identity-marks";

// Next's own 404 page styles itself inline, which the Content-Security-Policy refuses: black text on a dark page.
export default function NotFound() {
  return (
    <main>
      <div className="island" aria-hidden="true" />
      <section className="talk">
        <div className="bubble">
          <p>
            <strong>There is no page at this address.</strong>{" "}
            <a href="/">Go to the island</a>
          </p>
        </div>
      </section>
      <IdentityMarks />
    </main>
  );
}
