// Privacy page. Every statement describes what the code does: when storage, services or deletion change
// (backend/routes_account.py, routes_analyses.py, routes_chat.py, src/llm_client.py), change this text too.
import { Link } from "react-router";
import {
  ContactEmail,
  LegalPage,
  LegalSection,
  LINK_CLASS,
} from "@/components/LegalPage";

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy"
      description="What FeeLens AI stores, who processes it and how you delete it."
    >
      <LegalSection title="The short version">
        <p>
          FeeLens AI is a B.Sc. Computer Science student project at the
          University of Mumbai. Please{" "}
          <strong>upload only sample or public bank documents</strong>, never
          personal statements or signed agreements. The text of your PDF is
          sent to an AI service. The site shows no ads and has no analytics or
          tracking code.
        </p>
      </LegalSection>

      <LegalSection title="What is stored">
        <ul>
          <li>
            <strong>Account:</strong> your email address, name, role and
            sign-up date. If you use a password, it is stored only as a hash.
            With Google sign-in, Google shares your name, email address and
            profile picture. A photo you upload yourself is saved at a public
            web address.
          </li>
          <li>
            <strong>Uploaded PDFs:</strong> the file, its name and page count,
            in private storage.
          </li>
          <li>
            <strong>Results:</strong> the charges found, their pages and quotes,
            the summary, the red flags and a copy of each PDF report you
            download.
          </li>
          <li>
            <strong>Chats about a document:</strong> your questions and the
            answers, plus the document text split into short passages for
            searching. General questions to the assistant are not saved to your
            account.
          </li>
          <li>
            <strong>Temporary server copies:</strong> requests to the AI service
            (document text or chat question) and its answers are cached on the
            backend server&rsquo;s temporary disk, so a repeated request does
            not call the AI again. This disk is wiped when the server restarts.
          </li>
          <li>
            <strong>In your browser:</strong> your login session, light or dark
            theme, whether the sidebar is open, and the page to return to after
            Google sign-in.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="Who processes it">
        <ul>
          <li>
            <strong>Supabase:</strong> login, database and file storage, in
            Mumbai, India.
          </li>
          <li>
            <strong>Google Gemini:</strong> reads the document text and your
            chat questions to find charges and write answers. We use the free
            tier, so Google may use this content to improve its products.
          </li>
          <li>
            <strong>Groq:</strong> a second AI service. The site admin can
            switch to it, and it then reads the same text in place of Gemini.
            Gemini still prepares documents for chat search.
          </li>
          <li>
            <strong>Render:</strong> runs the backend server, in Singapore.
            Uploaded files pass through it.
          </li>
          <li>
            <strong>Vercel:</strong> hosts the website pages.
          </li>
          <li>
            <strong>Brevo:</strong> sends account emails, such as confirmation
            links and password reset codes, so it receives your email address.
          </li>
          <li>
            <strong>Google sign-in:</strong> only if you choose
            &ldquo;Continue with Google&rdquo;.
          </li>
        </ul>
        <p>
          These services may keep their own technical logs, such as IP
          addresses, under their own privacy policies.
        </p>
      </LegalSection>

      <LegalSection title="Who can see it">
        <p>
          Other users cannot see your documents, results or chats. The site
          admin can see your account details, results and document chats, and can
          correct a wrong value.
        </p>
      </LegalSection>

      <LegalSection title="How to delete your data">
        <ul>
          <li>
            <strong>One analysis:</strong> delete it from History or its results
            page. Its results, chat and saved report are removed. The PDF is
            removed too, unless another of your analyses uses the same file.
          </li>
          <li>
            <strong>One chat:</strong> choose &ldquo;New chat&rdquo; in the
            assistant while that document is selected.
          </li>
          <li>
            <strong>All analyses:</strong> Profile, then &ldquo;Delete all my
            analyses&rdquo;. You can download your results there first.
          </li>
          <li>
            <strong>Your account:</strong> Profile, then &ldquo;Delete
            account&rdquo;. This removes your login, profile, photo, PDFs,
            reports, results and chats, and cannot be undone.
          </li>
        </ul>
        <p>
          After an account is deleted, an internal log keeps its ID, role, the
          date, and how many files, documents and analyses were removed. It does
          not keep your name or email address. If an admin changed or deleted
          one of your analyses, the log also keeps that action, which can
          include the file name or the corrected value. Deleting here does not
          remove what the AI services already received, and cached copies stay
          until the server restarts.
        </p>
      </LegalSection>

      <LegalSection title="Questions">
        <p>
          Write to <ContactEmail />, also if you cannot sign in and want your
          data deleted. See also the{" "}
          <Link to="/terms" className={LINK_CLASS}>
            terms of use
          </Link>
          .
        </p>
      </LegalSection>
    </LegalPage>
  );
}
