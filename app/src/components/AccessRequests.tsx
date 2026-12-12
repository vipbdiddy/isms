import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useStore } from '../lib/store';
import { colors, space } from '../lib/theme';
import { timeAgo } from '../lib/time';
import type { AccessRequest, LovedOne } from '../lib/types';
import { PersonRow } from './PersonRow';
import { ReportPanel } from './ReportPanel';
import { Button, ErrorNote, TextButton, styles } from './ui';

const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'them';

/**
 * Someone asking to see your loved one's page: who they are, how they knew them, and your answer. Saying
 * no is quiet: they're never told. `showWhose` names the loved one, for lists that aren't on their page.
 */
export function RequestRow({ request, lovedOneName, showWhose }: { request: AccessRequest; lovedOneName: string; showWhose?: boolean }) {
  const { nameOf, answerAccessRequest, reportRequest } = useStore();
  const [answering, setAnswering] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [error, setError] = useState<string>();
  const name = nameOf(request.requesterId) || 'Someone';
  const first = firstName(lovedOneName);

  const answer = async (allow: boolean) => {
    setAnswering(true);
    setError(undefined);
    try {
      await answerAccessRequest(request, allow);
    } catch (e) {
      console.warn('Could not answer the request', e);
      setError('Couldn’t save your answer. Check your connection and try again.');
      setAnswering(false);
    }
  };

  return (
    <PersonRow
      personId={request.requesterId}
      name={name}
      note={`${showWhose ? `Asked to see ${lovedOneName}’s page` : 'Asked to see this page'} · ${timeAgo(request.createdAt)}`}>
      <View style={local.note}>
        <Text style={styles.hint}>How they knew {first}</Text>
        <Text style={styles.body}>{request.note}</Text>
      </View>
      {reporting ? (
        <ReportPanel onCancel={() => setReporting(false)} onReport={(reason) => reportRequest(request, reason)} />
      ) : (
        <>
          <View style={local.row}>
            <View style={{ flex: 1 }}>
              <Button title="No thanks" variant="secondary" onPress={() => answer(false)} disabled={answering} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title={answering ? 'Saving…' : 'Let them in'} onPress={() => answer(true)} disabled={answering} />
            </View>
          </View>
          <Text style={styles.hint}>
            Let in, they see {first}’s page and its memories, like the people you share {first} with. If you say no,
            they’re never told, and can’t ask again.
          </Text>
          <TextButton title="Report what they wrote" color={colors.muted} onPress={() => setReporting(true)} />
        </>
      )}
      {error ? <ErrorNote message={error} /> : null}
    </PersonRow>
  );
}

/** Someone you let in to see your loved one's page, who you can stop letting in. */
function LetInRow({ request, lovedOneName }: { request: AccessRequest; lovedOneName: string }) {
  const { nameOf, answerAccessRequest } = useStore();
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string>();
  const name = nameOf(request.requesterId) || 'Someone';
  const first = firstName(lovedOneName);

  const remove = async () => {
    setError(undefined);
    try {
      await answerAccessRequest(request, false);
    } catch (e) {
      console.warn('Could not remove them', e);
      setError('Couldn’t remove them. Check your connection and try again.');
    }
  };

  return (
    <PersonRow
      personId={request.requesterId}
      name={name}
      note={`Let in ${timeAgo(request.respondedAt ?? request.createdAt)}: “${request.note}”`}>
      {asking ? (
        <View style={{ gap: space.sm }}>
          <Text style={styles.body}>
            Stop letting {name === 'Someone' ? 'them' : firstName(name)} see {first}’s page? They can’t ask again. Anything
            they added stays, and you can remove it.
          </Text>
          <View style={local.row}>
            <View style={{ flex: 1 }}>
              <Button title="Keep" variant="secondary" onPress={() => setAsking(false)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Remove" variant="danger" onPress={remove} />
            </View>
          </View>
        </View>
      ) : (
        <TextButton title="Remove" color={colors.muted} onPress={() => setAsking(true)} />
      )}
      {error ? <ErrorNote message={error} /> : null}
    </PersonRow>
  );
}

/** On your loved one's page: who's asking to see it, and who you let in. */
export function PageRequests({ lovedOne }: { lovedOne: LovedOne }) {
  const { requestsFor, letInTo } = useStore();
  const waiting = requestsFor(lovedOne.id);
  const letIn = letInTo(lovedOne.id);
  if (waiting.length === 0 && letIn.length === 0) return null;
  return (
    <View style={{ gap: space.sm }}>
      {waiting.length > 0 ? (
        <>
          <Text style={styles.subheading}>
            {waiting.length === 1 ? 'Someone asked to see this page' : `${waiting.length} people asked to see this page`}
          </Text>
          {waiting.map((r) => (
            <RequestRow key={r.id} request={r} lovedOneName={lovedOne.name} />
          ))}
        </>
      ) : null}
      {letIn.length > 0 ? (
        <>
          <Text style={styles.subheading}>People you let in</Text>
          {letIn.map((r) => (
            <LetInRow key={r.id} request={r} lovedOneName={lovedOne.name} />
          ))}
        </>
      ) : null}
    </View>
  );
}

const local = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm },
  note: { gap: 2, paddingLeft: space.md, borderLeftWidth: 3, borderLeftColor: colors.accentSoft },
});
