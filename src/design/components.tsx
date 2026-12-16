import { jsx, type Child } from "hono/jsx";

type FieldProps = {
  id: string;
  label: string;
  value?: string;
  options?: string[];
  hint?: string;
  error?: string;
  disabled?: boolean;
  type?: "text" | "email";
  pattern?: string;
  minlength?: number;
  maxlength?: number;
  autocapitalize?: string;
  autocomplete?: string;
  prefix?: string;
};

export function Field({ id, label, value, options, hint, error, disabled, type = "text", prefix, ...inputAttrs }: FieldProps) {
  const message = error || hint;
  const hintId = message ? `${id}-hint` : undefined;
  const attrs = {
    id, name: id, class: "fi", disabled,
    "aria-invalid": error ? "true" as const : undefined,
    "aria-describedby": hintId,
  };
  const input = jsx("input", { type, ...attrs, value, ...inputAttrs });
  return (
    <div>
      <label class="fi-l" for={id}>{label}</label>
      {options ? (
        <div class="selw">
          <select {...attrs}>
            {options.map(option => <option value={option} selected={option === value}>{option}</option>)}
          </select>
        </div>
      ) : prefix ? (
        // TODO(row 25 or the next asset version): move this inline style to a class in a new versioned stylesheet
        <div style="display:flex;align-items:center;gap:8px"><span aria-hidden="true">{prefix}</span>{input}</div>
      ) : input}
      {message && <p id={hintId} class={error ? "note field-error" : "note"}>{message}</p>}
    </div>
  );
}

export function GreenFireball() {
  return <span class="green-fireball" aria-hidden="true" />;
}

export function Readout({ label, value, detail, live }: { label: string; value: string; detail: Child; live?: boolean }) {
  return (
    <div class="ro">
      <div class="ro-l">{live && <GreenFireball />}{label}</div>
      <div class="ro-v">{value}</div>
      <div class="ro-m">{detail}</div>
    </div>
  );
}

type NoticeProps = { children: Child } & (
  | { kind: "quiet"; title?: never }
  | { kind: "tinted" | "error"; title?: string }
);

export function Notice({ kind, title, children }: NoticeProps) {
  if (kind === "quiet") return <p class="note">{children}</p>;
  return (
    <div class={kind === "error" ? "tnote notice-error" : "tnote"}>
      {title && <h3>{title}</h3>}
      <p>{children}</p>
    </div>
  );
}

export function Card({ title, text, href, action }: { title: string; text: string; href: string; action: string }) {
  return (
    <div class="fig">
      <h3>{title}</h3>
      <p>{text}</p>
      <a href={href} class="btn btn-primary">{action}</a>
    </div>
  );
}
