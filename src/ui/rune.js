// 마스코트 루네(Atelier와 같은 그림, vendor/atelier/src/ui/mascot.js): 이 앱에선 안내에만 쓴다(사용자 결정 12-08)
//   빈 화면·오류 창의 표정, 처음 안내·예제 튜토리얼 말풍선. 왼쪽 위 로고·앱 아이콘은 그대로.
import { runeFace, moodFor } from "../../vendor/atelier/src/ui/mascot.js";
export const face = (mood = "basic", size = 64) => { const e = runeFace(mood, size); e.classList.add("rune"); return e; };
export const faceFor = (title, size) => face(moodFor({ title }), size);
