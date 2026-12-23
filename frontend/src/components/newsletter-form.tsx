"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/services/api";

export function NewsletterForm({ id = "newsletter-email" }: { id?: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setState("busy");
    try {
      const result = await api<{ ok: boolean; alreadySubscribed: boolean }>(
        "/public/newsletter/subscribe",
        { method: "POST", body: { email }, csrf: false },
      );
      setState("done");
      setMessage(
        result.alreadySubscribed
          ? "You're already subscribed — see you in the next issue."
          : "Subscribed. Welcome aboard!",
      );
      setEmail("");
    } catch (err) {
      setState("error");
      setMessage(err instanceof Error ? err.message : "Subscription failed. Try again.");
    }
  }

  return (
    <div>
      <form onSubmit={onSubmit} className="mx-auto flex max-w-md flex-col gap-2 sm:flex-row">
        <label htmlFor={id} className="sr-only">
          Email address
        </label>
        <Input
          id={id}
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
        />
        <Button type="submit" className="shrink-0" disabled={state === "busy"}>
          {state === "busy" ? "Subscribing…" : "Subscribe"}
        </Button>
      </form>
      {message && (
        <p
          role={state === "error" ? "alert" : "status"}
          className={`mt-3 text-sm ${state === "error" ? "text-error-strong" : "text-success-strong"}`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
