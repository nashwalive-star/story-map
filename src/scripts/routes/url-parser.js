function extractPathnameSegments(path) {
  const splitUrl = path.split('/').filter(segment => segment !== '');
  
  return {
    resource: splitUrl[0] || null,
    id: splitUrl[1] || null,
    action: splitUrl[2] || null
  };
}

function constructRouteFromSegments(pathSegments) {
  let pathname = '';

  if (pathSegments.resource) {
    pathname = `/${pathSegments.resource}`;
  }

  // Handle special case: /stories/add
  if (pathSegments.resource === 'stories' && pathSegments.id === 'add') {
    return '/stories/add';
  }

  if (pathSegments.id && pathSegments.id !== 'add') {
    pathname += '/:id';
  }

  if (pathSegments.action) {
    pathname += `/${pathSegments.action}`;
  }

  return pathname || '/';
}

export function getActivePathname() {
  return location.hash.replace('#', '') || '/';
}

export function getActiveRoute() {
  const pathname = getActivePathname();
  const urlSegments = extractPathnameSegments(pathname);
  
  console.log('🔍 URL Parsing:', { 
    pathname, 
    segments: urlSegments,
    constructedRoute: constructRouteFromSegments(urlSegments)
  });
  
  return constructRouteFromSegments(urlSegments);
}

export function parseActivePathname() {
  const pathname = getActivePathname();
  return extractPathnameSegments(pathname);
}

export function getRoute(pathname) {
  const urlSegments = extractPathnameSegments(pathname);
  return constructRouteFromSegments(urlSegments);
}

export function parsePathname(pathname) {
  return extractPathnameSegments(pathname);
}