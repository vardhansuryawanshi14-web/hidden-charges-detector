// Old "Ask the Document" address: the chat is now the FeeLens Assistant widget, which picks this analysis
// automatically on its Results page.
import { Navigate, useParams } from "react-router";

export default function AskDocument() {
  const { id = "" } = useParams();
  return <Navigate to={`/analyses/${id}`} replace />;
}
