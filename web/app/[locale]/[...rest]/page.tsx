import { notFound } from "next/navigation";

// Without it an unknown address gets Next's own page, in English only
export default function UnknownPage() {
  notFound();
}
