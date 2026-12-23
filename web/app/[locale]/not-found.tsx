import { NotFoundMessage } from "@/components/not-found-message";
import { Frame } from "@/components/shell/frame";

export default function NotFound() {
  return (
    <Frame>
      <NotFoundMessage />
    </Frame>
  );
}
