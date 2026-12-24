/** Re-mounts on every navigation, so each new page arrives with a soft fade. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="jeeva-page-enter">{children}</div>;
}
