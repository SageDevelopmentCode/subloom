import { router, useNavigation, type Href } from 'expo-router';

/** Opens the next question. A second quick tap comes while it is already sliding in, and must not open it twice. */
export function useNextPage() {
  const navigation = useNavigation();
  return (href: Href) => {
    if (navigation.isFocused()) router.push(href);
  };
}
