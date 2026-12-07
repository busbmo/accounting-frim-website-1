import React, { useEffect, useRef, useState } from 'react';
import {
  CONTACT_FORM_CONTENT,
  FAQ_HEADER,
  FAQ_ITEMS,
  FIRM,
} from '../config';
import { createConsultationRecord } from '../lib/firebase';
import type { ContactPrefillPayload } from './ChatBot';
import { DrawRule, MaskLines, RevealFade } from './MotionPrimitives';

interface ContactFaqProps {
  prefill?: ContactPrefillPayload | null;
}

export const ContactFaq: React.FC<ContactFaqProps> = ({
  prefill = null,
}) => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [businessType, setBusinessType] = useState(
    CONTACT_FORM_CONTENT.businessTypes[0]
  );
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const userEditedNameRef = useRef(false);
  const userEditedEmailRef = useRef(false);
  const userEditedPhoneRef = useRef(false);
  const userEditedBusinessTypeRef = useRef(false);
  const lastPrefillIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!prefill || prefill.id === lastPrefillIdRef.current) return;
    lastPrefillIdRef.current = prefill.id;

    if (!userEditedNameRef.current && prefill.name) {
      setName(prefill.name);
    }

    if (!userEditedEmailRef.current && prefill.email) {
      setEmail(prefill.email);
    }

    if (!userEditedPhoneRef.current && prefill.phone) {
      setPhone(prefill.phone);
    }

    if (
      !userEditedBusinessTypeRef.current &&
      prefill.businessType &&
      CONTACT_FORM_CONTENT.businessTypes.includes(prefill.businessType)
    ) {
      setBusinessType(prefill.businessType);
    }

    setNotes(prefill.notes);
    setSubmitted(false);
  }, [prefill]);

  const toggleFaq = (idx: number) => {
    setOpenIndex((prev) => (prev === idx ? null : idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedName || !trimmedEmail || !trimmedPhone) {
      setFormError('Please complete Name, Email, and Phone.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setFormError('Please enter a valid email address.');
      return;
    }

    void createConsultationRecord({
      name: trimmedName,
      email: trimmedEmail,
      phone: trimmedPhone,
      service: 'Consultation Inquiry',
      businessType: businessType || 'Not specified',
      day: 'Not specified',
      time: 'Not specified',
      source: 'contact-form',
    }).catch((err) => {
      console.error('Failed to store contact submission in Firestore:', err);
    });

    setFormError('');
    setSubmitted(true);
  };

  const telHref = `tel:${FIRM.phone.replace(/[^+\d]/g, '')}`;

  return (
    <section
      id="contact"
      className="w-full bg-[#1E2947] text-[#FFFFFF]"
      style={{
        paddingTop: 'clamp(72px, 7.8125vw, 150px)',
        paddingBottom: 'clamp(72px, 7.8125vw, 150px)',
      }}
    >
      <div className="page-container">
        <div
          className="grid grid-cols-1 lg:grid-cols-[46fr_54fr] items-start"
          style={{ gap: 'clamp(48px, 6.25vw, 120px)' }}
        >
          {/* Left Column: FAQ */}
          <div>
            <RevealFade>
              <p className="type-eyebrow text-[#FFFFFF] mb-[clamp(14px,1.25vw,24px)]">
                {FAQ_HEADER.eyebrow}
              </p>
            </RevealFade>

            <MaskLines
              as="h2"
              lines={FAQ_HEADER.headlineLines}
              className="type-h2-contact text-[#FFFFFF]"
            />

            <div style={{ marginTop: 'clamp(40px, 4.1667vw, 80px)' }}>
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openIndex === idx;
                return (
                  <div
                    key={item.index}
                    style={{
                      borderTop:
                        idx === 0
                          ? '1px solid rgba(255, 255, 255, 0.35)'
                          : undefined,
                      borderBottom: '1px solid rgba(255, 255, 255, 0.35)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleFaq(idx)}
                      aria-expanded={isOpen}
                      aria-controls={`faq-answer-${idx}`}
                      className="w-full py-[clamp(22px,1.6667vw,32px)] flex items-center justify-between text-left bg-transparent border-0 cursor-pointer gap-4"
                    >
                      <span
                        className="flex items-baseline flex-1"
                        style={{ gap: 'clamp(14px, 1.25vw, 24px)' }}
                      >
                        <span
                          className="type-index shrink-0"
                          style={{ color: 'rgba(255, 255, 255, 0.7)' }}
                        >
                          {item.index}
                        </span>
                        <span className="type-step-title text-[#FFFFFF]">
                          {item.question}
                        </span>
                      </span>

                      {/* 24px, 2px stroke plus/minus icon */}
                      <span
                        className="relative w-[24px] h-[24px] shrink-0 flex items-center justify-center"
                        aria-hidden="true"
                      >
                        <span className="block w-[24px] h-[2px] bg-[#FFFFFF]" />
                        <span
                          className="absolute w-[2px] h-[24px] bg-[#FFFFFF] transition-transform duration-300"
                          style={{
                            transform: isOpen ? 'scaleY(0)' : 'scaleY(1)',
                          }}
                        />
                      </span>
                    </button>

                    <div
                      id={`faq-answer-${idx}`}
                      className={`faq-content ${isOpen ? 'is-open' : ''}`}
                    >
                      <div className="faq-content-inner">
                        <p
                          className="type-body max-w-[620px] pb-[clamp(24px,1.875vw,36px)]"
                          style={{
                            color: 'rgba(255, 255, 255, 0.8)',
                            paddingLeft: 'calc(clamp(14px, 1.25vw, 24px) + 3.2ch)',
                          }}
                        >
                          {item.answer}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Contact Form + Address & Phone */}
          <div>
            <RevealFade>
              <p className="type-eyebrow text-[#FFFFFF] mb-[clamp(24px,1.875vw,36px)]">
                {CONTACT_FORM_CONTENT.eyebrow}
              </p>
            </RevealFade>

            {submitted ? (
              <div className="py-8">
                <h3 className="type-h3 text-[#FFFFFF]">
                  {CONTACT_FORM_CONTENT.successMessage}
                </h3>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                noValidate
                className="flex flex-col"
                style={{ gap: 'clamp(24px, 1.875vw, 36px)' }}
              >
                <div>
                  <label
                    htmlFor="contact-name"
                    className="type-eyebrow block mb-2"
                    style={{ color: 'rgba(255, 255, 255, 0.8)' }}
                  >
                    Name
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => {
                      userEditedNameRef.current = true;
                      setName(e.target.value);
                      if (formError) setFormError('');
                    }}
                    className="w-full h-[56px] bg-transparent border-0 border-b border-white/60 text-[#FFFFFF] type-body focus:border-b-[#FFFFFF] focus:outline-none transition-colors duration-200"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-email"
                    className="type-eyebrow block mb-2"
                    style={{ color: 'rgba(255, 255, 255, 0.8)' }}
                  >
                    Email
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => {
                      userEditedEmailRef.current = true;
                      setEmail(e.target.value);
                      if (formError) setFormError('');
                    }}
                    className="w-full h-[56px] bg-transparent border-0 border-b border-white/60 text-[#FFFFFF] type-body focus:border-b-[#FFFFFF] focus:outline-none transition-colors duration-200"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-phone"
                    className="type-eyebrow block mb-2"
                    style={{ color: 'rgba(255, 255, 255, 0.8)' }}
                  >
                    Phone
                  </label>
                  <input
                    id="contact-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => {
                      userEditedPhoneRef.current = true;
                      setPhone(e.target.value);
                      if (formError) setFormError('');
                    }}
                    className="w-full h-[56px] bg-transparent border-0 border-b border-white/60 text-[#FFFFFF] type-body focus:border-b-[#FFFFFF] focus:outline-none transition-colors duration-200"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contact-business-type"
                    className="type-eyebrow block mb-2"
                    style={{ color: 'rgba(255, 255, 255, 0.8)' }}
                  >
                    Business Type
                  </label>
                  <select
                    id="contact-business-type"
                    value={businessType}
                    onChange={(e) => {
                      userEditedBusinessTypeRef.current = true;
                      setBusinessType(e.target.value);
                    }}
                    className="w-full h-[56px] bg-transparent border-0 border-b border-white/60 text-[#FFFFFF] type-body focus:border-b-[#FFFFFF] focus:outline-none transition-colors duration-200 cursor-pointer"
                  >
                    {CONTACT_FORM_CONTENT.businessTypes.map((type) => (
                      <option
                        key={type}
                        value={type}
                        className="bg-[#1E2947] text-[#FFFFFF]"
                      >
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                <input type="hidden" name="notes" value={notes} />

                {formError && (
                  <p className="text-[16px] text-[#FFFFFF] font-medium" role="alert">
                    {formError}
                  </p>
                )}

                <div className="pt-2">
                  <button
                    type="submit"
                    className="btn-base btn-form btn-white"
                  >
                    {CONTACT_FORM_CONTENT.submitLabel}
                  </button>
                </div>
              </form>
            )}

            {/* Address and Phone below form */}
            <div style={{ marginTop: 'clamp(48px, 4.1667vw, 80px)' }}>
              <DrawRule color="rgba(255, 255, 255, 0.35)" />

              <div
                className="grid grid-cols-1 sm:grid-cols-2"
                style={{
                  marginTop: 'clamp(24px, 1.875vw, 36px)',
                  gap: 'clamp(16px, 1.25vw, 24px)',
                }}
              >
                <div className="type-body text-[#FFFFFF]">
                  {FIRM.address.map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>

                <div className="type-body text-[#FFFFFF]">
                  <a
                    href={telHref}
                    className="text-[#FFFFFF] no-underline hover:underline underline-offset-4"
                  >
                    {FIRM.phone}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
