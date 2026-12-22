import { addNote, deleteNote, updateNote } from "./actions";

export interface NoteRow {
  id: string;
  kind: "principle" | "strategy";
  content: string;
}

const INPUT_CLASS =
  "w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900 outline-none focus:border-brand-cyan dark:border-gray-700 dark:bg-gray-800 dark:text-gray-100 dark:focus:border-brand-cyan";

// 평소에는 읽기 전용 목록만 보여주고, "편집"을 펼치면 항목마다 고치거나 지우고 맨 아래에서 새로 추가할 수 있다.
// 펼침은 <details>라 자바스크립트가 필요 없다.
export default function NoteSection({
  kind,
  title,
  subtitle,
  notes,
}: {
  kind: NoteRow["kind"];
  title: string;
  subtitle?: string;
  notes: NoteRow[];
}) {
  return (
    <section className="panel mb-6 rounded-2xl p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <h2 className="glow-gold text-base font-bold text-brand-gold">{title}</h2>
        {subtitle && <p className="text-xs text-gray-500 dark:text-gray-400">- {subtitle}</p>}
      </div>

      {notes.length === 0 ? (
        <p className="text-sm text-gray-400">아직 등록된 {title} 없음.</p>
      ) : (
        <ol className="flex flex-col gap-1.5 text-sm text-gray-700 dark:text-gray-300">
          {notes.map((note, index) => (
            <li key={note.id} className="flex gap-2">
              <span className="w-5 shrink-0 font-semibold text-gray-400">{index + 1}.</span>
              <span>{note.content}</span>
            </li>
          ))}
        </ol>
      )}

      <details className="mt-4">
        <summary className="cursor-pointer text-xs text-gray-400 hover:text-gray-100">편집</summary>

        <ol className="mt-3 flex flex-col gap-2">
          {notes.map((note, index) => (
            <li key={note.id} className="flex items-start gap-2">
              <span className="w-5 shrink-0 pt-2 text-sm font-semibold text-gray-400">
                {index + 1}.
              </span>
              <form action={updateNote.bind(null, note.id)} className="flex flex-1 gap-2">
                <textarea
                  name="content"
                  defaultValue={note.content}
                  rows={2}
                  required
                  className={`${INPUT_CLASS} [field-sizing:content]`}
                />
                <button
                  type="submit"
                  className="shrink-0 self-start rounded-lg bg-gray-900 px-3 py-2 text-sm font-semibold text-white dark:bg-gray-100 dark:text-gray-900"
                >
                  저장
                </button>
              </form>
              <form action={deleteNote.bind(null, note.id)} className="shrink-0 pt-2">
                <button type="submit" className="text-sm font-medium text-red-500 underline">
                  삭제
                </button>
              </form>
            </li>
          ))}
        </ol>

        <form action={addNote.bind(null, kind)} className="mt-4 flex gap-2">
          <textarea
            name="content"
            rows={2}
            required
            placeholder={`새 ${title} 입력`}
            className={`${INPUT_CLASS} [field-sizing:content]`}
          />
          <button
            type="submit"
            className="shrink-0 self-start rounded-lg bg-brand-cyan px-4 py-2 text-sm font-semibold text-gray-950 hover:brightness-110"
          >
            추가
          </button>
        </form>
      </details>
    </section>
  );
}
