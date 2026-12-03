export default function SimpleModal({ isOpen, onClose, title, children, wide = false }) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className={`bg-white rounded-2xl p-6 w-full ${wide ? 'max-w-2xl' : 'max-w-md'} shadow-xl relative max-h-[90vh] overflow-y-auto`}
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute top-4 right-4 text-neutral-400 hover:text-neutral-700">✕</button>
        <h2 className="text-lg font-semibold text-neutral-800 mb-4">{title}</h2>
        {children}
      </div>
    </div>
  );
}
