import { EditorApp } from "@/components/editor/EditorApp";

export default async function EditorPage({ params }: { params: Promise<{ workId: string }> }) {
  const { workId } = await params;
  return <EditorApp workId={workId} />;
}
