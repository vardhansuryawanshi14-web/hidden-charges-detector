// Terms page: plain rules for using a student project.
import { Link } from "react-router";
import {
  ContactEmail,
  LegalPage,
  LegalSection,
  LINK_CLASS,
} from "@/components/LegalPage";

export default function Terms() {
  return (
    <LegalPage
      title="Terms of use"
      description="Simple rules for using FeeLens AI."
    >
      <LegalSection title="A student project">
        <p>
          FeeLens AI is a B.Sc. Computer Science final-semester project at the
          University of Mumbai, made by Vardhan Suryawanshi. It is free to use.
          It is not a bank or a lender, and no bank has approved it or is
          connected to it.
        </p>
      </LegalSection>

      <LegalSection title="Not financial advice">
        <p>
          The results, red flags, comparisons, cost estimates and chat answers
          are for information only. They are{" "}
          <strong>not financial or legal advice</strong>. Do not decide to sign,
          borrow or pay based on this site alone.
        </p>
      </LegalSection>

      <LegalSection title="Results can be wrong">
        <p>
          An AI reads your document and can miss a charge or misread one.
          &ldquo;Verified&rdquo; means only that the quote was found in your
          PDF, not that the value is right. Always check the original document
          and ask the bank if something is unclear.
        </p>
      </LegalSection>

      <LegalSection title="Using the site">
        <ul>
          <li>
            Upload only sample or public bank documents that you are allowed to
            share. Do not upload personal statements, signed agreements or
            someone else&rsquo;s private information.
          </li>
          <li>
            Do not try to break the site, get into other accounts or get around
            its limits on file size, pages and chat questions.
          </li>
          <li>The admin can block an account that misuses the site.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Availability">
        <p>
          The site runs on free hosting. It can be slow to start, reach a daily
          AI limit, change or go offline without notice. Keep your own copy of
          anything you need.
        </p>
      </LegalSection>

      <LegalSection title="Your data and contact">
        <p>
          The{" "}
          <Link to="/privacy" className={LINK_CLASS}>
            privacy page
          </Link>{" "}
          explains what is stored and how to delete it. Questions:{" "}
          <ContactEmail />
        </p>
      </LegalSection>
    </LegalPage>
  );
}
