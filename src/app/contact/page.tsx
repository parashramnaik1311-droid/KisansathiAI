"use client";

import React, { useState } from "react";
import {
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  Phone,
  Send,
  ShieldCheck,
} from "lucide-react";
import PublicSiteHeader from "@/components/PublicSiteHeader";
import PublicSiteFooter from "@/components/PublicSiteFooter";
import { BUSINESS_INFO } from "@/data/websiteCatalog";

export default function ContactPage() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [topic, setTopic] = useState("Order / Payment Support");
  const [message, setMessage] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !message.trim()) return;
    setSubmitted(true);
    const subject = encodeURIComponent(`[Me-Kisan OS Support] ${topic} - ${name}`);
    const body = encodeURIComponent(
      `Name: ${name}\nPhone: ${phone || "N/A"}\nTopic: ${topic}\n\nMessage:\n${message}`
    );
    window.location.href = `mailto:${BUSINESS_INFO.supportEmail}?subject=${subject}&body=${body}`;
  };

  return (
    <div className="min-h-screen bg-[#F7FAF5] text-[#142815] dark:bg-[#060D09] dark:text-[#F1F5F2]">
      <PublicSiteHeader />

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
        <section className="rounded-3xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16] sm:p-8">
          <h1 className="text-2xl font-black text-[#14532D] dark:text-[#8BC34A] sm:text-3xl">
            Contact Us &amp; Grievance Redressal
          </h1>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
            Reach {BUSINESS_INFO.legalEntity} for order assistance, seller onboarding, Razorpay payment queries, refunds, or technical support.
          </p>
        </section>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {/* Contact Details */}
          <div className="space-y-4 rounded-2xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16]">
            <h2 className="text-lg font-black text-[#1B5E20] dark:text-[#8BC34A]">
              Official Contact &amp; Registered Office
            </h2>

            <div className="space-y-3.5 text-sm">
              <div className="flex items-start gap-3">
                <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
                <div>
                  <p className="text-xs font-bold uppercase text-gray-500">Registered Office Address</p>
                  <p className="font-semibold">{BUSINESS_INFO.address}</p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Phone className="mt-0.5 h-5 w-5 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
                <div>
                  <p className="text-xs font-bold uppercase text-gray-500">Customer Support Phone</p>
                  <a href={BUSINESS_INFO.supportPhoneHref} className="font-black text-[#1B5E20] underline dark:text-[#8BC34A]">
                    {BUSINESS_INFO.supportPhone}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Mail className="mt-0.5 h-5 w-5 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
                <div>
                  <p className="text-xs font-bold uppercase text-gray-500">Official Support Email</p>
                  <a href={`mailto:${BUSINESS_INFO.supportEmail}`} className="font-black text-[#1B5E20] underline dark:text-[#8BC34A]">
                    {BUSINESS_INFO.supportEmail}
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#1B5E20] dark:text-[#8BC34A]" />
                <div>
                  <p className="text-xs font-bold uppercase text-gray-500">Operational Hours</p>
                  <p className="font-semibold">{BUSINESS_INFO.workingHours}</p>
                </div>
              </div>

              <div className="rounded-xl border border-[#DCE8D8] bg-[#F4FAF0] p-4 dark:border-[#26382E] dark:bg-[#16271D]">
                <p className="flex items-center gap-1.5 text-xs font-black text-[#1B5E20] dark:text-[#8BC34A]">
                  <ShieldCheck className="h-4 w-4" />
                  Grievance &amp; Escalation Desk (RBI / Razorpay Compliance)
                </p>
                <p className="mt-1 text-xs font-semibold">
                  {BUSINESS_INFO.grievanceOfficer}
                </p>
                <p className="mt-0.5 text-xs text-gray-600 dark:text-gray-300">
                  Email: {BUSINESS_INFO.grievanceEmail} • Response SLA: Within 24 business hours; payment &amp; refund disputes resolved within 5–7 business days.
                </p>
              </div>
            </div>
          </div>

          {/* Support Request Form */}
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl border border-[#DCE8D8] bg-white p-6 shadow-sm dark:border-[#26382E] dark:bg-[#111D16]"
          >
            <h2 className="text-lg font-black text-[#1B5E20] dark:text-[#8BC34A]">
              Send Us a Message
            </h2>

            {submitted && (
              <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-3 text-xs font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Your email client has been opened to send this ticket to {BUSINESS_INFO.supportEmail}.</span>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-bold text-gray-600 dark:text-gray-300">
                Your Full Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ramesh Patil"
                className="w-full rounded-xl border border-[#DCE8D8] bg-[#FAFDF8] px-3.5 py-2.5 text-sm outline-none focus:border-[#1B5E20] dark:border-[#26382E] dark:bg-[#0B150F]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-gray-600 dark:text-gray-300">
                Mobile Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 9XXXXXXXXX"
                className="w-full rounded-xl border border-[#DCE8D8] bg-[#FAFDF8] px-3.5 py-2.5 text-sm outline-none focus:border-[#1B5E20] dark:border-[#26382E] dark:bg-[#0B150F]"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-gray-600 dark:text-gray-300">
                Query Category
              </label>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full rounded-xl border border-[#DCE8D8] bg-[#FAFDF8] px-3.5 py-2.5 text-sm outline-none focus:border-[#1B5E20] dark:border-[#26382E] dark:bg-[#0B150F]"
              >
                <option value="Order / Payment Support">Order / Payment Support</option>
                <option value="Refund & Cancellation">Refund &amp; Cancellation</option>
                <option value="Seller / Krushi Kendra Onboarding">Seller / Krushi Kendra Onboarding</option>
                <option value="Product / Delivery Feedback">Product / Delivery Feedback</option>
                <option value="Grievance Escalation">Grievance Escalation</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-gray-600 dark:text-gray-300">
                Message / Order ID *
              </label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write your query or Order ID here..."
                className="w-full rounded-xl border border-[#DCE8D8] bg-[#FAFDF8] px-3.5 py-2.5 text-sm outline-none focus:border-[#1B5E20] dark:border-[#26382E] dark:bg-[#0B150F]"
              />
            </div>

            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1B5E20] px-5 py-3 text-sm font-black text-white shadow-sm hover:bg-[#144718] dark:bg-[#8BC34A] dark:text-[#0B120E]"
            >
              <Send className="h-4 w-4" />
              <span>Send Support Request</span>
            </button>
          </form>
        </div>
      </main>

      <PublicSiteFooter />
    </div>
  );
}
