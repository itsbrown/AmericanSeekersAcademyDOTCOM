import type { RefObject } from "react";

type FormProtectionFieldsProps = {
  honeypot: string;
  onHoneypotChange: (value: string) => void;
  siteKey: string | null;
  containerRef: RefObject<HTMLDivElement>;
  fieldId: string;
};

export default function FormProtectionFields({
  honeypot,
  onHoneypotChange,
  siteKey,
  containerRef,
  fieldId,
}: FormProtectionFieldsProps) {
  return (
    <>
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: "-10000px",
          top: "auto",
          width: "1px",
          height: "1px",
          overflow: "hidden",
        }}
      >
        <label htmlFor={fieldId}>Leave this field empty</label>
        <input
          id={fieldId}
          name="asa_hp"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(event) => onHoneypotChange(event.target.value)}
        />
      </div>
      {siteKey ? <div ref={containerRef} className="my-3" /> : null}
    </>
  );
}
