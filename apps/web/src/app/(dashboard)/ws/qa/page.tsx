import { redirect } from 'next/navigation';

export default function QaWorkspaceIndexPage() {
  redirect('/ws/qa/releases');
}
