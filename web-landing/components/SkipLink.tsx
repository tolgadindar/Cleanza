export default function SkipLink() {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-[var(--accent)] focus:px-4 focus:py-3 focus:text-[#2f3520] focus:outline-none focus:ring-2 focus:ring-white"
    >
      İçeriğe atla
    </a>
  );
}
