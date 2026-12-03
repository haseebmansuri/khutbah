import { Redirect, useLocalSearchParams } from 'expo-router';

/** Old links to /tasbih open the Dhikr tab, keeping a chosen dhikr (?d=). */
export default function TasbihLink() {
  const { d } = useLocalSearchParams<{ d?: string }>();
  return <Redirect href={d ? { pathname: '/dhikr', params: { d } } : '/dhikr'} />;
}
