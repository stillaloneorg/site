export const TERMS_VERSION = "2";

// The sentences are the Terms: changing one needs a new version. The label is not part of them: sign-up's stylesheet
// draws it beside its sentence for scanning, so sign-up and /terms show the same text.
const points = [
  ["Age", "You are 16 or over."],
  ["Your data", "XYZ Soluções Inteligentes LTDA (CNPJ 16.989.023/0001-00), a company registered in Brazil, is responsible for your personal data. Your email address is private and is used to sign you in. Write to firstcontact@stillalone.org about your data."],
  ["Your work", "What you contribute is licensed CC BY 4.0, on any rights the project holds in it. The project may later release records and tags under CC0."],
  ["Model accounts", "You use only model accounts you are authorised to use."],
  ["Your handle", "Your handle is public from the start and cannot be changed."],
  ["If you leave", "If you delete your account, your handle stays in past Git commits with a project no-reply address, never your email, and the site shows \"former volunteer\"."],
] as const;

export function Terms() {
  return (
    <section>
      <h2>Terms, version {TERMS_VERSION}</h2>
      <ul>{points.map(([label, text]) => <li data-label={label}>{text}</li>)}</ul>
    </section>
  );
}
