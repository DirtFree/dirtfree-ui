import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

@Component({ standalone: true, templateUrl: './legacy-city-redirect.component.html' })
export class LegacyCityRedirectComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  ngOnInit(): void {
    const slug = this.route.snapshot.queryParamMap.get('city');
    void this.router.navigate(slug ? ['/city', slug] : ['/']);
  }
}
