interface StatCardProps {
  label: string;
  value: string | number;
  caption: string;
}

export function StatCard({ label, value, caption }: StatCardProps) {
  return (
    <article className="bg-white border border-gray-200 rounded-[8px] p-[18px] flex flex-col gap-[6px]">
      <span className="text-[13px] font-medium leading-[18px] text-gray-600">{label}</span>
      <span className="text-[24px] font-bold leading-8 text-gray-900">{value}</span>
      <span className="text-[12px] font-normal leading-4 text-gray-500">{caption}</span>
    </article>
  );
}
