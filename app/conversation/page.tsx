import ConversationUpload from "@/components/ConversationUpload";

export default function ConversationPage() {
  return (
    <div className="space-y-8">
      <div>
        <p className="chip bg-indigo-100 text-indigo-800">Uploaded conversation · provenance labelled</p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight">Conversation reliability check</h1>
        <p className="mt-2 max-w-3xl text-slate-600">
          Upload or paste one whole conversation, for example 10 visitor questions and the AI
          answers they received. Every turn is checked for leaked internal errors, unanswered or
          refused questions, citations, completeness, unsafe claims, and consistency, then rolled
          up into one overall reliability score. Failures land in the Owner Inbox.
        </p>
        <p className="mt-2 max-w-3xl text-sm text-slate-500">
          Honest limit: without expected facts in the upload, factual correctness is not verified
          against ground truth. Add expectedFacts in JSON to check specific facts. Latency and
          quota are only checked when the upload carries that metadata. Nothing here calls a model.
        </p>
      </div>
      <ConversationUpload />
    </div>
  );
}
