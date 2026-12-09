import { useEffect, useRef, useState } from "react";
import { Modal } from "../components/Modal";
import { NoticeBanner } from "../components/NoticeBanner";
import { PortalHeader } from "../components/PortalHeader";
import { StatCard } from "../components/StatCard";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import {
  connectAlumniAsync,
  ensureRoleSessionAsync,
  postJobFromAlumniAsync,
  sendMessageReplyAsync,
  showToast,
} from "../store/portalSlice";
import { DEFAULT_PROFILES } from "../store/seedData";

const INPUT_CLASS =
  "w-full h-[38px] bg-gray-50 border border-gray-200 rounded-[6px] px-3 text-[13px] font-normal leading-[18px] text-gray-600 placeholder:text-gray-600/75 outline-none transition-colors focus:bg-white focus:border-blue-600 focus:text-gray-900 focus:ring-3 focus:ring-blue-600/12";

export function AlumniDashboardPage() {
  const dispatch = useAppDispatch();
  const session = useAppSelector((state) => state.portal.session);
  const stats = useAppSelector((state) => state.portal.alumniStats);
  const directory = useAppSelector((state) => state.portal.directory);
  const messages = useAppSelector((state) => state.portal.messages);
  const notices = useAppSelector((state) => state.portal.notices);

  const [searchQuery, setSearchQuery] = useState("");
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [activePeer, setActivePeer] = useState<{ peerId: string; name: string } | null>(null);
  const [replyText, setReplyText] = useState("");
  const [postJobOpen, setPostJobOpen] = useState(false);

  const [jobTitle, setJobTitle] = useState("");
  const [jobCompany, setJobCompany] = useState("");
  const [jobLocation, setJobLocation] = useState("");
  const [jobComp, setJobComp] = useState("");

  const replyInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = "Alumni Dashboard — Alumni Portal";
    void dispatch(ensureRoleSessionAsync("alumni"));
  }, [dispatch]);

  const userLabel =
    session?.role === "alumni" ? session.displayLabel : DEFAULT_PROFILES.alumni.displayLabel;

  const query = searchQuery.trim().toLowerCase();
  const filteredDirectory = directory.filter((person) => {
    if (!query) return true;
    return (
      person.name.toLowerCase().includes(query) ||
      person.batch.toLowerCase().includes(query) ||
      person.role.toLowerCase().includes(query) ||
      person.company.toLowerCase().includes(query)
    );
  });

  const activeMessage = messages.find((m) => m.id === activeMessageId) || null;
  const targetName = activePeer?.name || activeMessage?.sender.split(" (")[0];
  const replyPlaceholder = targetName ? `Reply to ${targetName}...` : "Write a reply...";

  function handleDirectoryAction(personId: string, personName: string, connected: boolean) {
    if (connected) {
      const targetMsg = messages.find(
        (m) => m.peerId === personId || m.sender.toLowerCase().startsWith(personName.toLowerCase())
      );
      setActiveMessageId(targetMsg ? targetMsg.id : null);
      setActivePeer({ peerId: personId, name: personName });
      replyInputRef.current?.focus();
      return;
    }
    void dispatch(connectAlumniAsync({ personId, personName }));
  }

  function handleReplySubmit(event: React.FormEvent) {
    event.preventDefault();
    const clean = replyText.trim();
    if (!clean) {
      replyInputRef.current?.focus();
      return;
    }
    const targetMsg = activeMessage || messages[0];
    const peerId = activePeer?.peerId || targetMsg?.peerId;
    const recipientLabel = activePeer?.name || targetMsg?.sender.split(" (")[0] || "Alumni";

    void dispatch(
      sendMessageReplyAsync({
        messageId: targetMsg?.id,
        peerId,
        recipientLabel,
        text: clean,
      })
    );
    setReplyText("");
  }

  function handlePostJobSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!jobTitle.trim() || !jobCompany.trim()) {
      dispatch(
        showToast({ message: "Please enter both job title and company.", variant: "error" })
      );
      return;
    }
    void dispatch(
      postJobFromAlumniAsync({
        title: jobTitle,
        company: jobCompany,
        location: jobLocation,
        compensation: jobComp,
      })
    );
    setJobTitle("");
    setJobCompany("");
    setJobLocation("");
    setJobComp("");
    setPostJobOpen(false);
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-100">
      <PortalHeader
        roleBadge="Alumni"
        userLabel={userLabel}
        primaryActionLabel="+ Post Job"
        onPrimaryAction={() => setPostJobOpen(true)}
      />

      <main className="w-full max-w-[1280px] mx-auto px-4 sm:px-8 pt-[26px] pb-8 flex flex-col gap-[22px]">
        <div className="flex flex-col gap-[2px]">
          <h1 className="m-0 text-[20px] font-bold leading-[27px] text-gray-900">
            Alumni Dashboard
          </h1>
          <p className="m-0 text-[12px] font-normal leading-4 text-gray-500">
            Connect with batchmates, reply to messages, and post jobs
          </p>
        </div>

        <NoticeBanner notices={notices} />

        <section className="grid grid-cols-1 md:grid-cols-3 gap-5" aria-label="Alumni summary statistics">
          <StatCard label="Connections" value={stats.connections} caption="Batchmates & juniors" />
          <StatCard label="Jobs Posted" value={stats.jobsPosted} caption="Open positions" />
          <StatCard label="Events" value={stats.events} caption="Upcoming meets" />
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-[minmax(0,716fr)_minmax(300px,480fr)] gap-5 items-start">
          <article className="bg-white border border-gray-200 rounded-[8px] p-[22px] flex flex-col gap-[14px]">
            <h2 className="m-0 text-[15px] font-semibold leading-5 text-gray-900">
              Alumni Directory
            </h2>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name or batch year..."
              aria-label="Search alumni by name or batch year"
              className="w-full h-9 bg-gray-50 border border-gray-200 rounded-[6px] px-3 text-[13px] font-normal leading-[18px] text-gray-600 placeholder:text-gray-600/75 outline-none transition-colors focus:bg-white focus:border-blue-600 focus:text-gray-900 focus:ring-3 focus:ring-blue-600/12"
            />

            <div className="flex flex-col gap-[14px]">
              {filteredDirectory.length === 0 ? (
                <div className="bg-gray-50 border border-dashed border-gray-200 rounded-[6px] p-5 text-center text-[12px] text-gray-500">
                  No alumni matched your search.
                </div>
              ) : (
                filteredDirectory.map((person) => (
                  <div
                    key={person.id}
                    className="bg-gray-50 border border-gray-200 rounded-[6px] p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-[10px]"
                  >
                    <div className="w-9 h-9 rounded-full bg-blue-50 text-blue-700 text-[12px] font-semibold leading-4 flex items-center justify-center shrink-0">
                      {person.initials}
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
                      <div className="text-[13px] font-semibold leading-[18px] text-gray-900 truncate">
                        {person.name}
                      </div>
                      <div className="text-[12px] font-normal leading-4 text-gray-600 truncate">
                        Batch {person.batch} &middot; {person.role} @ {person.company}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleDirectoryAction(person.id, person.name, person.connected)
                      }
                      className={`h-[30px] px-3 rounded-[6px] text-[12px] font-semibold leading-4 cursor-pointer shrink-0 transition-colors ${
                        person.connected
                          ? "bg-white hover:bg-gray-50 border border-gray-200 text-gray-900"
                          : "bg-blue-600 hover:bg-blue-700 text-white"
                      }`}
                    >
                      {person.connected ? "Message" : "Connect"}
                    </button>
                  </div>
                ))
              )}
            </div>
          </article>

          <article className="bg-white border border-gray-200 rounded-[8px] p-[22px] flex flex-col gap-[14px]">
            <h2 className="m-0 text-[15px] font-semibold leading-5 text-gray-900">Messages</h2>
            <div className="flex flex-col gap-[14px]">
              {messages.map((msg) => {
                const isSelected = activeMessageId === msg.id;
                return (
                  <button
                    key={msg.id}
                    type="button"
                    onClick={() => {
                      setActiveMessageId(msg.id);
                      if (msg.peerId) {
                        setActivePeer({ peerId: msg.peerId, name: msg.sender.split(" (")[0] });
                      } else {
                        setActivePeer(null);
                      }
                      replyInputRef.current?.focus();
                    }}
                    className={`w-full text-left border rounded-[6px] p-3 flex items-center gap-[10px] cursor-pointer transition-colors ${
                      isSelected
                        ? "bg-blue-50 border-blue-200"
                        : "bg-gray-50 border-gray-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="w-9 h-9 rounded-full bg-blue-50 text-blue-700 text-[12px] font-semibold leading-4 flex items-center justify-center shrink-0">
                      {msg.initials}
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
                      <div className="text-[12px] font-semibold leading-4 text-gray-900 truncate">
                        {msg.sender}
                      </div>
                      <div className="text-[12px] font-normal leading-4 text-gray-600 truncate">
                        {msg.preview}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleReplySubmit} className="flex items-center gap-2 w-full">
              <input
                ref={replyInputRef}
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder={replyPlaceholder}
                aria-label="Write a reply"
                className="flex-1 min-w-0 h-9 bg-gray-50 border border-gray-200 rounded-[6px] px-3 text-[13px] font-normal leading-[18px] text-gray-600 placeholder:text-gray-600/75 outline-none transition-colors focus:bg-white focus:border-blue-600 focus:text-gray-900 focus:ring-3 focus:ring-blue-600/12"
              />
              <button
                type="submit"
                className="h-9 px-[14px] rounded-[6px] bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-semibold leading-4 cursor-pointer shrink-0 transition-colors"
              >
                Send
              </button>
            </form>
          </article>
        </section>
      </main>

      <Modal open={postJobOpen} title="Post a Job or Internship" onClose={() => setPostJobOpen(false)}>
        <form onSubmit={handlePostJobSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-[6px]">
            <label htmlFor="job-title-input" className="text-[12px] font-semibold leading-4 text-gray-900">
              Job Title
            </label>
            <input
              id="job-title-input"
              type="text"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="e.g., Frontend Engineering Intern"
              required
              autoFocus
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-[6px]">
            <label htmlFor="job-company-input" className="text-[12px] font-semibold leading-4 text-gray-900">
              Company
            </label>
            <input
              id="job-company-input"
              type="text"
              value={jobCompany}
              onChange={(e) => setJobCompany(e.target.value)}
              placeholder="e.g., Google"
              required
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-[6px]">
            <label htmlFor="job-location-input" className="text-[12px] font-semibold leading-4 text-gray-900">
              Location
            </label>
            <input
              id="job-location-input"
              type="text"
              value={jobLocation}
              onChange={(e) => setJobLocation(e.target.value)}
              placeholder="e.g., Bengaluru"
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex flex-col gap-[6px]">
            <label htmlFor="job-comp-input" className="text-[12px] font-semibold leading-4 text-gray-900">
              Stipend / CTC
            </label>
            <input
              id="job-comp-input"
              type="text"
              value={jobComp}
              onChange={(e) => setJobComp(e.target.value)}
              placeholder="e.g., ₹35,000/mo or ₹12 LPA"
              className={INPUT_CLASS}
            />
          </div>

          <div className="flex justify-end gap-2 mt-1">
            <button
              type="button"
              onClick={() => setPostJobOpen(false)}
              className="h-9 px-[14px] rounded-[6px] bg-white hover:bg-gray-50 border border-gray-200 text-gray-900 text-[12px] font-semibold leading-4 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="h-9 px-[14px] rounded-[6px] bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-semibold leading-4 cursor-pointer"
            >
              Submit Job
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
