"use client";

import { useState } from "react";
import { useSendMessageMutation } from "../redux/api/messagesApi/messagesApi";
import { useSection } from "../hooks/useSection";

const Contact = () => {
  const [sendMessage, { isLoading }] = useSendMessageMutation();
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [status, setStatus] = useState({ type: "", text: "" });

  const intro = useSection("contact", "intro");
  const info = useSection("contact", "info");
  const formContent = useSection("contact", "form");

  const updateField = (field) => (event) => {
    setForm((current) => ({ ...current, [field]: event.target.value }));
    if (status.text) setStatus({ type: "", text: "" });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setStatus({ type: "", text: "" });

    const name = form.name.trim();
    const email = form.email.trim();
    const message = form.message.trim();

    if (!name) {
      setStatus({ type: "error", text: "Please enter your name." });
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setStatus({ type: "error", text: "Please enter a valid email address." });
      return;
    }
    if (!message) {
      setStatus({ type: "error", text: "Please write your message." });
      return;
    }

    try {
      await sendMessage({ name, email, message }).unwrap();
      setForm({ name: "", email: "", message: "" });
      setStatus({
        type: "success",
        text: "Thanks for reaching out! We will get back to you soon.",
      });
    } catch (error) {
      console.error("Failed to send message:", error);
      setStatus({
        type: "error",
        text: error?.data?.error || "Something went wrong. Please try again.",
      });
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg)] px-5 py-10 text-slate-800">
      <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-[2rem] bg-white p-8 shadow-lg md:p-10">
          <p className="text-sm font-semibold uppercase tracking-[0.3em] text-amber-700">{intro.eyebrow}</p>
          <h1 className="mt-3 text-4xl font-bold">{intro.title}</h1>
          <p className="mt-4 text-lg text-slate-600">
            {intro.description}
          </p>

          <div className="mt-8 space-y-4">
            <div>
              <h3 className="font-semibold">{info.visitTitle}</h3>
              <p className="text-slate-600">{info.visitText}</p>
            </div>
            <div>
              <h3 className="font-semibold">{info.callTitle}</h3>
              <p className="text-slate-600">{info.callText}</p>
            </div>
            <div>
              <h3 className="font-semibold">{info.emailTitle}</h3>
              <p className="text-slate-600">{info.emailText}</p>
            </div>
          </div>
        </section>

        <section className="rounded-[2rem] bg-[#2f241d] p-8 text-white shadow-lg md:p-10">
          <h2 className="text-2xl font-semibold">{formContent.formTitle}</h2>
          <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
            <input
              type="text"
              name="name"
              value={form.name}
              onChange={updateField("name")}
              placeholder="Your Name"
              className="w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 outline-none ring-0 placeholder:text-white/70"
            />
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={updateField("email")}
              placeholder="Your Email"
              className="w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 outline-none ring-0 placeholder:text-white/70"
            />
            <textarea
              rows="5"
              name="message"
              value={form.message}
              onChange={updateField("message")}
              placeholder="Your Message"
              className="w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 outline-none ring-0 placeholder:text-white/70"
            />
            <button
              type="submit"
              disabled={isLoading}
              className="rounded-full bg-amber-500 px-5 py-3 font-semibold text-slate-900 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoading ? "Sending…" : "Send Message"}
            </button>

            {status.text && (
              <p
                role={status.type === "error" ? "alert" : "status"}
                className={`rounded-xl px-4 py-3 text-sm ${
                  status.type === "error"
                    ? "bg-red-500/20 text-red-100"
                    : "bg-green-500/20 text-green-100"
                }`}
              >
                {status.text}
              </p>
            )}
          </form>
        </section>
      </div>

    </div>
  );
};

export default Contact;
