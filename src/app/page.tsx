import { Conversation } from "@/conversation/conversation";
import { IdentityMarks } from "@/identity/identity-marks";

export default function Page() {
  return (
    <main>
      <Conversation />
      <IdentityMarks blogHref="/blog" />
    </main>
  );
}
