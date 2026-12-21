// The crest cropped to the face, which is all that reads at 40px.
import crestMarkUrl from "../../assets/crest-mark.png";

/** Our Club's mark: the cropped crest at 40px. Decorative. */
export function CrestMark() {
  return (
    <img
      src={crestMarkUrl}
      alt=""
      width={40}
      height={40}
      className="block size-10 shrink-0"
    />
  );
}
