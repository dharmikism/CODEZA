import Image from "next/image";
import Link from "next/link";

export function Brand() {
  return (
    <Link href="/" aria-label="Codeza home" className="inline-flex shrink-0 items-center gap-2">
      <Image src="/icon.svg" width={40} height={36} unoptimized alt="" className="w-8 sm:w-10" />
      <span className="wordmark hidden md:inline">Codeza</span>
    </Link>
  );
}
