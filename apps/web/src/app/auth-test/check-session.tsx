"use client";

import { useState } from "react";

export function Check() {
  const [message, setMessage] = useState("");
  async function check() {
    setMessage("Verifica in corso...");
    try {
      const response = await fetch("/auth-test/check", { cache: "no-store" });
      if (response.status === 401) return setMessage("Sessione assente o scaduta. Accedi di nuovo.");
      if (!response.ok) return setMessage("Verifica NestJS fallita (HTTP " + response.status + ").");
      const { subject } = await response.json();
      setMessage("Identità verificata da NestJS: " + subject);
    } catch {
      setMessage("Servizio non raggiungibile.");
    }
  }
  return <section>
    <button className="underline" onClick={check}>Verifica identità e accesso a NestJS</button>
    <p role="status">{message}</p>
  </section>;
}
