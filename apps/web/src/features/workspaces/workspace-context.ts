import { useOutletContext } from 'react-router';
import type { Workspace } from '@/lib/api-types';

/** The workspace of the current page, with the user's role in it. */
export const useCurrentWorkspace = () => useOutletContext<Workspace>();

/**
 * Hides what the user may not do. This is a courtesy, not security: the API checks the role itself.
 */
export const canWrite = ({ role }: Workspace) => role !== 'VIEWER';
