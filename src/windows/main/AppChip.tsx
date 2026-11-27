/** "● VS Code": the app a chat or question is about. `small` for list rows. */
export function AppChip({ app, small = false }: { app: string; small?: boolean }) {
  return (
    <span className={`app-chip ${small ? 'app-chip--small' : ''}`} title={`About ${app}`}>
      <span className="app-chip__dot" aria-hidden="true" />
      {app}
    </span>
  );
}
