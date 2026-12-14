pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscards(logRotator(numToKeepStr: '15'))
    }

    parameters {
        choice(
            name: 'DEPLOY_TARGET',
            choices: ['docker-compose', 'kubernetes-helm'],
            description: 'Target environment for automated deployment (Task 7)'
        )
        string(
            name: 'REGISTRY',
            defaultValue: 'ghcr.io/freshmart-kigali',
            description: 'Container registry prefix'
        )
    }

    environment {
        APP_VERSION = "1.0.${BUILD_NUMBER}"
        BACKEND_IMAGE = "${params.REGISTRY}/freshmart-backend"
        FRONTEND_IMAGE = "${params.REGISTRY}/freshmart-frontend"
        CI = "true"
    }

    stages {
        // Task 3: Checkout & Build Stage
        stage('Checkout') {
            steps {
                checkout scm
                sh 'git rev-parse --short HEAD > .git_sha || echo "local" > .git_sha'
            }
        }

        stage('Install & Lint') {
            parallel {
                stage('Backend Dependencies & Lint') {
                    steps {
                        dir('backend') {
                            sh 'npm ci'
                            sh 'npm run lint'
                        }
                    }
                }
                stage('Frontend Lint') {
                    steps {
                        dir('frontend') {
                            sh 'npm run lint'
                        }
                    }
                }
            }
        }

        // Task 4: Automated Unit & Integration Tests
        stage('Unit Tests') {
            parallel {
                stage('Backend Unit Tests') {
                    steps {
                        dir('backend') {
                            sh 'npx jest tests/unit --ci --reporters=default --reporters=jest-junit'
                        }
                    }
                    post {
                        always {
                            junit allowEmptyResults: true, testResults: 'backend/junit.xml'
                        }
                    }
                }
                stage('Frontend Unit Tests') {
                    steps {
                        dir('frontend') {
                            sh 'npm test'
                        }
                    }
                }
            }
        }

        stage('Integration Tests') {
            steps {
                dir('backend') {
                    sh 'npx jest tests/integration --ci --reporters=default --reporters=jest-junit --coverage'
                }
            }
            post {
                always {
                    junit allowEmptyResults: true, testResults: 'backend/junit.xml'
                }
            }
        }

        // Task 5: Static Application Security Testing (SAST) & Image Scanning
        stage('SAST & Security Scan') {
            parallel {
                stage('Dependency Audit (npm audit)') {
                    steps {
                        dir('backend') {
                            sh 'npm audit --omit=dev --audit-level=high'
                        }
                    }
                }
                stage('Semgrep SAST') {
                    steps {
                        sh '''
                          docker run --rm -v "$(pwd):/src" returntocorp/semgrep:latest \
                            semgrep scan --config auto --config /src/security/semgrep-rules.yml \
                            --error --exclude node_modules /src/backend/src /src/frontend/public
                        '''
                    }
                }
            }
        }

        // Task 3 (cont.): Docker Build Stage
        stage('Build Docker Images') {
            steps {
                sh """
                  docker build -t ${BACKEND_IMAGE}:${APP_VERSION} -t freshmart-backend:${APP_VERSION} ./backend
                  docker build -t ${FRONTEND_IMAGE}:${APP_VERSION} -t freshmart-frontend:${APP_VERSION} ./frontend
                """
            }
        }

        stage('Container Vulnerability Scan (Trivy)') {
            steps {
                sh """
                  docker run --rm -v /var/run/docker.sock:/var/run/docker.sock aquasec/trivy:latest \
                    image --exit-code 1 --severity CRITICAL --ignore-unfixed freshmart-backend:${APP_VERSION}
                  docker run --rm -v /var/run/docker.sock:/var/run/docker.sock aquasec/trivy:latest \
                    image --exit-code 1 --severity CRITICAL --ignore-unfixed freshmart-frontend:${APP_VERSION}
                """
            }
        }

        // Task 7: Automated Deployment with Jenkins (Zero-Downtime Strategy)
        stage('Deploy to FreshMart System') {
            steps {
                script {
                    if (params.DEPLOY_TARGET == 'docker-compose') {
                        sh """
                          export APP_VERSION=${APP_VERSION}
                          docker compose up -d --no-deps --build backend frontend
                          docker compose up -d db
                        """
                    } else {
                        sh """
                          helm upgrade --install freshmart ./helm/freshmart \
                            --namespace freshmart \
                            --create-namespace \
                            --set backend.image.repository=freshmart-backend \
                            --set backend.image.tag=${APP_VERSION} \
                            --set frontend.image.repository=freshmart-frontend \
                            --set frontend.image.tag=${APP_VERSION} \
                            --wait --timeout 5m
                        """
                    }
                }
            }
        }

        stage('Post-Deploy Smoke Test') {
            steps {
                script {
                    if (params.DEPLOY_TARGET == 'docker-compose') {
                        sh '''
                          sleep 5
                          curl -sf http://127.0.0.1:4000/health
                          curl -sf http://127.0.0.1:4000/ready
                          curl -sf http://127.0.0.1:8080/nginx-health
                        '''
                    } else {
                        sh '''
                          kubectl rollout status deployment/freshmart-backend -n freshmart --timeout=120s
                          kubectl rollout status deployment/freshmart-frontend -n freshmart --timeout=120s
                        '''
                    }
                }
            }
        }
    }

    post {
        success {
            echo "FreshMart pipeline succeeded for version ${APP_VERSION} (target: ${params.DEPLOY_TARGET})"
        }
        failure {
            echo "FreshMart pipeline failed. Check test, SAST, or deployment logs."
        }
    }
}
