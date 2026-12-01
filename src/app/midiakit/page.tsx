import { MidiakitBook } from "@/components/midiakit/MidiakitBook";
import { MidiakitLogin } from "@/components/midiakit/MidiakitLogin";
import { MEDIAKIT_PAGE_COUNT, midiakitOpen } from "@/lib/midiakit";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Mídia Kit",
  robots: { index: false, follow: false },
};

export default async function MidiakitPage() {
  const open = await midiakitOpen();

  return (
    <div className="on-dark min-h-dvh bg-[#14120f] text-white">
      {open ? <MidiakitBook pages={MEDIAKIT_PAGE_COUNT} /> : <MidiakitLogin />}
    </div>
  );
}
