// Small stroke icons from the canvas. Decorative, so screen readers skip them.
const base = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2,
  strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, style: { flexShrink: 0 } } as const;

export const PlayIcon = () => <svg {...base}><path d="M7 4v16l13-8z" /></svg>;
export const UploadIcon = ({ size = 18 }: { size?: number }) => (
  <svg {...base} width={size} height={size}><path d="M12 16V4" /><path d="m6 10 6-6 6 6" /><path d="M4 20h16" /></svg>
);
export const LockIcon = () => <svg {...base}><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>;
export const FileIcon = ({ size = 18 }: { size?: number }) => (
  <svg {...base} width={size} height={size}><path d="M14 3H6v18h12V7z" /><path d="M14 3v4h4" /></svg>
);
export const BackIcon = () => <svg {...base}><path d="M19 12H5" /><path d="m11 6-6 6 6 6" /></svg>;
export const AlertIcon = ({ size = 18 }: { size?: number }) => (
  <svg {...base} width={size} height={size}><circle cx="12" cy="12" r="9" /><path d="M12 7v6" /><path d="M12 16.5v.5" /></svg>
);
export const PhoneIcon = () => <svg {...base}><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></svg>;
export const MailIcon = () => <svg {...base} width={20} height={20}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>;
export const ArrowIcon = () => <svg {...base}><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></svg>;