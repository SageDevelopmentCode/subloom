import { SchoolBench } from '@/components/bench/school-bench';
import { MyProfile } from '@/components/profile/my-profile';
import { useSession } from '@/lib/session';

/** The first tab: a sub's own profile, or a school's bench. */
export default function HomeScreen() {
  const { account } = useSession();
  if (account?.profile.role === 'sub' && account.sub) return <MyProfile account={account} />;
  return account?.school ? <SchoolBench account={account} /> : null;
}
