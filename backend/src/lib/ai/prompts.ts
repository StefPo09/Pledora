export function wrapUntrustedDocument(document: string): string {
  return [
    "<untrusted_document>",
    document.replaceAll("</untrusted_document>", "&lt;/untrusted_document&gt;"),
    "</untrusted_document>",
  ].join("\n");
}
